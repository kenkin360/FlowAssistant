var ThrowHelper=Function.extend(Function, function () {
	var _=this(ThrowHelper);
	ThrowHelper=_[ThrowHelper];

	function ThrowHelper() {
		_['base'].apply(this, arguments);
	}

	ThrowHelper.Throw=function (message) {
		let error=message instanceof Error?message:new Error(message);
		ThrowHelper.Report(error);
		throw error;
	};

	ThrowHelper.Report=function (error, description) {
		Diagnostics.Record(error, description);
	};
});
