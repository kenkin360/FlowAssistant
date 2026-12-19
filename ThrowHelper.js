var ThrowHelper=Function.extend(Function, function () {
	var _=this(ThrowHelper);
	ThrowHelper=_[ThrowHelper];
	let reported=new WeakSet();

	function ThrowHelper() {
		_['base'].apply(this, arguments);
	}

	ThrowHelper.Throw=function (message) {
		let error=message instanceof Error?message:new Error(message);
		ThrowHelper.Report(error);
		throw error;
	};

	ThrowHelper.Report=function (error, description, subject) {
		if (error instanceof Error) {
			if (true===reported.has(error)) {
				return;
			}
			reported.add(error);
		}
		Diagnostics.Record(error, description, false, subject);
	};
});
