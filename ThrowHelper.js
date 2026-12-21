var ThrowHelper=Function.extend(Function, function () {
	var _=this(ThrowHelper);
	ThrowHelper=_[ThrowHelper];

	function ThrowHelper() {
		_['base'].apply(this, arguments);
	}
	
	// Example: (ThrowHelper.Log).call(debugger, x);
	ThrowHelper.Log=function (x) {
		this.Log(x instanceof Error?x:new Error(x));
	};

	// Example: (ThrowHelper.Throw).call(debugger, x);
	ThrowHelper.Throw=function (x) {
		x=x instanceof Error?x:new Error(x);
		this.Log(x);
		throw x;
	};
});
